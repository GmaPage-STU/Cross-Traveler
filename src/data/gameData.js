// Pure JSON-serializable GAME_DATA & catalog aliases
export const GAME_DATA = {
  // 1. 10 點四屬性水晶與相剋規則 (地 -> 水 -> 火 -> 風 -> 地)
  crystals: {
    counters: {
      earth: 'water',
      water: 'fire',
      fire: 'wind',
      wind: 'earth'
    },
    catalog: {
      fire10:       { id: 'fire10',       name: '純火水晶 (火10)',       short: '🔥10',       elem: { fire: 10 },           desc: '極致剋風屬性敵人，注意被水屬性反剋' },
      water10:      { id: 'water10',      name: '純水水晶 (水10)',       short: '💧10',       elem: { water: 10 },          desc: '極致剋火屬性敵人 (打荒漠沙魔 BOSS 首選)' },
      earth10:      { id: 'earth10',      name: '純地水晶 (地10)',       short: '🟢10',       elem: { earth: 10 },          desc: '極致剋水屬性敵人 (打遺跡骸骨首選)' },
      wind10:       { id: 'wind10',       name: '純風水晶 (風10)',       short: '🌪️10',       elem: { wind: 10 },           desc: '極致剋地屬性敵人 (打劇毒仙人掌首選)' },
      water5fire5:  { id: 'water5fire5',  name: '水火水晶 (水5火5)',     short: '💧5🔥5',     elem: { water: 5, fire: 5 },  desc: '均衡對抗火與風，容錯率高' },
      earth5water5: { id: 'earth5water5', name: '地水水晶 (地5水5)',     short: '🟢5💧5',     elem: { earth: 5, water: 5 }, desc: '穩健應對水與火混合戰場' },
      fire5wind5:   { id: 'fire5wind5',   name: '火風水晶 (火5風5)',     short: '🔥5🌪️5',     elem: { fire: 5, wind: 5 },   desc: '針對地與風混合魔物群' },
      wind5earth5:  { id: 'wind5earth5',  name: '風地水晶 (風5地5)',     short: '🌪️5🟢5',     elem: { wind: 5, earth: 5 },  desc: '同時壓制地與水屬性魔物' }
    }
  },

  // 2. 營火經濟與開局資源配置
  shop: {
    startingGold: 200,
    startingSealCards: 2,
    startingInventory: { potion: 2, bread: 2, herb: 2 },
    sealCardPrice: 80,
    mpUnitPrice: 1,
    petFeedPrice: 35,
    petFeedLoyaltyGain: 25
  },

  // 3. 戰鬥消耗品清單
  items: {
    potion: { id: 'potion', name: '生命藥水', price: 50, icon: 'potion', desc: '恢復單體 600 HP（若隊友倒地，以 30% HP 復活）' },
    bread:  { id: 'bread',  name: '旅人麵包', price: 60, icon: 'bread',  desc: '恢復單體 120 MP（長戰線補師／法師必備料理）' },
    herb:   { id: 'herb',   name: '萬能淨化草', price: 40, icon: 'herb', desc: '解除劇毒／石化／混亂異常，並恢復 120 HP' }
  },

  // 4. 異常狀態定義
  statuses: {
    poison:  { label: '劇毒', icon: 'poison',  cls: 'st-poison',  vfx: 'status_poison' },
    petrify: { label: '石化', icon: 'petrify', cls: 'st-petrify', vfx: 'status_petrify' },
    confuse: { label: '混亂', icon: 'confuse', cls: 'st-confuse', vfx: 'status_confuse' }
  },

  // 5. 全 6 種荒漠與遺跡魔物圖鑑 (含純資料異常狀態觸發機率與權重池)
  bestiary: [
    {
      id: 'e1', name: '荒漠狂暴沙魔 (BOSS)', habitat: '荒漠北方祭壇', catchable: false, releaseGold: 0,
      crystal: { fire: 7, earth: 3 }, weaknesses: ['sword', 'water', 'bow', 'axe'],
      ailment: '😵 混亂',
      ailmentConfig: { chance: 0.28, turns: 2, pool: [{ key: 'confuse', weight: 1 }] },
      desc: '統治荒漠遺跡的熾熱魔神，血量低於 60% 或每 3 回合會蓄力施放全體【毀滅沙暴】，必須破盾打斷。'
    },
    {
      id: 'e2', name: '劇毒仙人掌怪', habitat: '荒漠前哨營地', catchable: true, releaseGold: 65,
      crystal: { earth: 8, water: 2 }, weaknesses: ['axe', 'fire', 'wind'],
      ailment: '🟣 劇毒',
      ailmentConfig: { chance: 0.36, turns: 3, pool: [{ key: 'poison', weight: 1 }] },
      desc: '帶刺的沙漠魔物，攻擊時常令旅人陷入劇毒狀態；收服後能施展多段毒針連射。'
    },
    {
      id: 'e3', name: '遺跡武裝骸骨', habitat: '荒漠東部巡邏道', catchable: true, releaseGold: 75,
      crystal: { water: 7, earth: 3 }, weaknesses: ['sword', 'earth', 'staff'],
      ailment: '🪨 石化',
      ailmentConfig: { chance: 0.30, turns: 2, pool: [{ key: 'petrify', weight: 1 }] },
      desc: '守護古代遺跡的亡靈槍兵，重擊有機率將目標石化定身；收服後具備優秀前排護衛能力。'
    },
    {
      id: 'e4', name: '暗影幽靈', habitat: '幽暗地下遺跡 (西側)', catchable: true, releaseGold: 90,
      crystal: { wind: 6, water: 4 }, weaknesses: ['fire', 'bow', 'sword'],
      ailment: '🟣 劇毒 / 😵 混亂',
      ailmentConfig: { chance: 0.38, turns: 2, pool: [{ key: 'poison', weight: 0.6 }, { key: 'confuse', weight: 0.4 }] },
      desc: '棲息於地城暗處的高敏捷靈體，擅長交替施放劇毒與混亂；收服後初始為 Lv.2 並自帶風水雙修技能。'
    },
    {
      id: 'e5', name: '古代石魔像', habitat: '幽暗地下遺跡 (東側)', catchable: true, releaseGold: 105,
      crystal: { earth: 9, fire: 1 }, weaknesses: ['axe', 'water', 'wind'],
      ailment: '🪨 石化',
      ailmentConfig: { chance: 0.34, turns: 2, pool: [{ key: 'petrify', weight: 1 }] },
      desc: '由遺跡符文驅動的厚重巨岩魔像，血厚且附帶石化威脅；收服後是全遊戲最堅固的坦系寵物。'
    },
    {
      id: 'e6', name: '遺跡暗黑法老 (BOSS)', habitat: '幽暗地下遺跡 (北方神殿)', catchable: false, releaseGold: 0,
      crystal: { water: 5, wind: 5 }, weaknesses: ['sword', 'earth', 'fire', 'bow'],
      ailment: '😵 混亂 / 🪨 石化',
      ailmentConfig: { chance: 0.35, turns: 2, pool: [{ key: 'confuse', weight: 0.6 }, { key: 'petrify', weight: 0.4 }] },
      desc: '沉睡於地下神殿深處的古代王者，擁有 12 層護盾，蓄力時會復甦倒下侍從並準備毀滅咒術。'
    }
  ],

  // 6. 雙區域 6 組戰鬥敵方編組
  formations: {
    patrol_cactus: [
      { id: 'e2_a', spriteId: 'e2', templateKey: 'e2', name: '劇毒仙人掌怪 A', isBoss: false, hp: 2750, maxHp: 2750, shield: 5, maxShield: 5, broken: false, charging: false, agi: 110, scale: 1.55, pos: [-5.1, 0, -2.1], crystal: { earth: 8, water: 2 }, weaknesses: ['axe', 'fire', 'wind'], goldReward: 75, expReward: 55 },
      { id: 'e2_b', spriteId: 'e2', templateKey: 'e2', name: '劇毒仙人掌怪 B', isBoss: false, hp: 2750, maxHp: 2750, shield: 5, maxShield: 5, broken: false, charging: false, agi: 106, scale: 1.55, pos: [-2.3, 0, -1.7], crystal: { earth: 8, water: 2 }, weaknesses: ['axe', 'fire', 'wind'], goldReward: 75, expReward: 55 },
      { id: 'e3_a', spriteId: 'e3', templateKey: 'e3', name: '遺跡武裝骸骨', isBoss: false, hp: 3000, maxHp: 3000, shield: 6, maxShield: 6, broken: false, charging: false, agi: 104, scale: 1.65, pos: [-3.9, 0, 1.0], crystal: { water: 7, earth: 3 }, weaknesses: ['sword', 'earth', 'staff'], goldReward: 85, expReward: 65 }
    ],
    patrol_skeleton: [
      { id: 'e3_a', spriteId: 'e3', templateKey: 'e3', name: '遺跡武裝骸骨 A', isBoss: false, hp: 2750, maxHp: 2750, shield: 6, maxShield: 6, broken: false, charging: false, agi: 108, scale: 1.65, pos: [-5.1, 0, -2.1], crystal: { water: 7, earth: 3 }, weaknesses: ['sword', 'earth', 'staff'], goldReward: 90, expReward: 68 },
      { id: 'e3_b', spriteId: 'e3', templateKey: 'e3', name: '遺跡武裝骸骨 B', isBoss: false, hp: 2750, maxHp: 2750, shield: 6, maxShield: 6, broken: false, charging: false, agi: 104, scale: 1.65, pos: [-2.3, 0, -1.7], crystal: { water: 7, earth: 3 }, weaknesses: ['sword', 'earth', 'staff'], goldReward: 90, expReward: 68 },
      { id: 'e2_a', spriteId: 'e2', templateKey: 'e2', name: '劇毒仙人掌怪', isBoss: false, hp: 2500, maxHp: 2500, shield: 5, maxShield: 5, broken: false, charging: false, agi: 110, scale: 1.55, pos: [-3.9, 0, 1.0], crystal: { earth: 8, water: 2 }, weaknesses: ['axe', 'fire', 'wind'], goldReward: 75, expReward: 55 }
    ],
    boss_sand: [
      { id: 'e1', spriteId: 'e1', templateKey: 'e1', name: '荒漠狂暴沙魔 (BOSS)', isBoss: true, hp: 16800, maxHp: 16800, shield: 12, maxShield: 12, broken: false, charging: false, agi: 102, scale: 2.45, pos: [-4.7, 0, -0.6], crystal: { fire: 7, earth: 3 }, weaknesses: ['sword', 'water', 'bow', 'axe'], goldReward: 260, expReward: 160 },
      { id: 'e2', spriteId: 'e2', templateKey: 'e2', name: '劇毒仙人掌怪 A', isBoss: false, hp: 2300, maxHp: 2300, shield: 4, maxShield: 4, broken: false, charging: false, agi: 106, scale: 1.55, pos: [-1.5, 0, -2.4], crystal: { earth: 8, water: 2 }, weaknesses: ['axe', 'fire', 'wind'], goldReward: 75, expReward: 55 },
      { id: 'e3', spriteId: 'e3', templateKey: 'e3', name: '遺跡武裝骸骨 B', isBoss: false, hp: 2500, maxHp: 2500, shield: 5, maxShield: 5, broken: false, charging: false, agi: 102, scale: 1.65, pos: [-1.9, 0, 0.9], crystal: { water: 7, earth: 3 }, weaknesses: ['sword', 'earth', 'staff'], goldReward: 85, expReward: 65 }
    ],
    patrol_wraith: [
      { id: 'e4_a', spriteId: 'e4', templateKey: 'e4', name: '暗影幽靈 A', isBoss: false, hp: 2850, maxHp: 2850, shield: 5, maxShield: 5, broken: false, charging: false, agi: 112, scale: 1.58, pos: [-5.1, 0, -2.1], crystal: { wind: 6, water: 4 }, weaknesses: ['fire', 'bow', 'sword'], goldReward: 105, expReward: 85 },
      { id: 'e4_b', spriteId: 'e4', templateKey: 'e4', name: '暗影幽靈 B', isBoss: false, hp: 2850, maxHp: 2850, shield: 5, maxShield: 5, broken: false, charging: false, agi: 108, scale: 1.58, pos: [-2.3, 0, -1.7], crystal: { wind: 6, water: 4 }, weaknesses: ['fire', 'bow', 'sword'], goldReward: 105, expReward: 85 },
      { id: 'e5_a', spriteId: 'e5', templateKey: 'e5', name: '古代石魔像', isBoss: false, hp: 3450, maxHp: 3450, shield: 6, maxShield: 6, broken: false, charging: false, agi: 78, scale: 1.88, pos: [-3.9, 0, 1.0], crystal: { earth: 9, fire: 1 }, weaknesses: ['axe', 'water', 'wind'], goldReward: 125, expReward: 95 }
    ],
    patrol_golem: [
      { id: 'e5_a', spriteId: 'e5', templateKey: 'e5', name: '古代石魔像 A', isBoss: false, hp: 3600, maxHp: 3600, shield: 6, maxShield: 6, broken: false, charging: false, agi: 80, scale: 1.88, pos: [-5.1, 0, -2.1], crystal: { earth: 9, fire: 1 }, weaknesses: ['axe', 'water', 'wind'], goldReward: 125, expReward: 95 },
      { id: 'e5_b', spriteId: 'e5', templateKey: 'e5', name: '古代石魔像 B', isBoss: false, hp: 3600, maxHp: 3600, shield: 6, maxShield: 6, broken: false, charging: false, agi: 76, scale: 1.88, pos: [-2.3, 0, -1.7], crystal: { earth: 9, fire: 1 }, weaknesses: ['axe', 'water', 'wind'], goldReward: 125, expReward: 95 },
      { id: 'e4_a', spriteId: 'e4', templateKey: 'e4', name: '暗影幽靈', isBoss: false, hp: 2900, maxHp: 2900, shield: 5, maxShield: 5, broken: false, charging: false, agi: 112, scale: 1.58, pos: [-3.9, 0, 1.0], crystal: { wind: 6, water: 4 }, weaknesses: ['fire', 'bow', 'sword'], goldReward: 105, expReward: 85 }
    ],
    boss_pharaoh: [
      { id: 'e6', spriteId: 'e6', templateKey: 'e6', name: '遺跡暗黑法老 (BOSS)', isBoss: true, hp: 10600, maxHp: 10600, shield: 10, maxShield: 10, broken: false, charging: false, agi: 110, scale: 2.55, pos: [-4.7, 0, -0.6], crystal: { water: 5, wind: 5 }, weaknesses: ['sword', 'earth', 'fire', 'bow'], goldReward: 380, expReward: 240 },
      { id: 'e4', spriteId: 'e4', templateKey: 'e4', name: '法老侍從・暗影幽靈', isBoss: false, hp: 2000, maxHp: 2000, shield: 5, maxShield: 5, broken: false, charging: false, agi: 112, scale: 1.6, pos: [-1.5, 0, -2.4], crystal: { wind: 6, water: 4 }, weaknesses: ['fire', 'bow', 'sword'], goldReward: 105, expReward: 85 },
      { id: 'e5', spriteId: 'e5', templateKey: 'e5', name: '法老護衛・古代石魔像', isBoss: false, hp: 2400, maxHp: 2400, shield: 6, maxShield: 6, broken: false, charging: false, agi: 80, scale: 1.88, pos: [-1.9, 0, 0.9], crystal: { earth: 9, fire: 1 }, weaknesses: ['axe', 'water', 'wind'], goldReward: 125, expReward: 95 }
    ]
  },

  // 7. 封印收服後的魔物寵物模板
  capturedPets: {
    e2: {
      id: 'cap_e2', sourceUnitId: 'e2', mirrorForParty: true, name: '劇毒仙人掌怪',
      crystal: { earth: 8, water: 2 }, lv: 1, exp: 0, nextExp: 100, atkMult: 1.0, loyalty: 72, releaseGold: 65,
      hp: 960, maxHp: 960, mp: 120, maxMp: 120, agi: 94,
      skills: [
        { id: 'ps_needle', name: '毒針連射', mp: 0, type: 'bow', hits: 2, mult: 0.72, vfx: 'multishot', desc: '2 段弓系毒針，擅長破盾' },
        { id: 'ps_thorn', name: '大地刺擊', mp: 14, type: 'earth', hits: 1, mult: 1.28, vfx: 'qiankun', desc: '地屬性重擊，可觸發人寵合擊' }
      ]
    },
    e3: {
      id: 'cap_e3', sourceUnitId: 'e3', mirrorForParty: true, name: '遺跡武裝骸骨',
      crystal: { water: 7, earth: 3 }, lv: 1, exp: 0, nextExp: 100, atkMult: 1.0, loyalty: 72, releaseGold: 75,
      hp: 1120, maxHp: 1120, mp: 100, maxMp: 100, agi: 90,
      skills: [
        { id: 'ps_spear', name: '骨槍突刺', mp: 0, type: 'sword', hits: 2, mult: 0.75, vfx: 'slash_combo', desc: '2 段劍槍突刺，可觸發人寵合擊' },
        { id: 'ps_bguard', name: '骨盾護衛', mp: 0, type: 'guard', hits: 0, mult: 0, desc: '舉起骨盾強化前排防禦減傷' }
      ]
    },
    e4: {
      id: 'cap_e4', sourceUnitId: 'e4', mirrorForParty: true, name: '暗影幽靈',
      crystal: { wind: 6, water: 4 }, lv: 2, exp: 0, nextExp: 145, atkMult: 1.1, loyalty: 70, releaseGold: 90,
      hp: 980, maxHp: 980, mp: 170, maxMp: 170, agi: 116,
      skills: [
        { id: 'ps_wraith_wind', name: '幽冥風刃', mp: 12, type: 'wind', hits: 2, mult: 0.8, vfx: 'wind_blade', desc: '2 段風屬性高速斬擊' },
        { id: 'ps_wraith_ice', name: '寒霜鬼火', mp: 16, type: 'water', hits: 1, mult: 1.35, vfx: 'frost', desc: '水屬性靈火直擊弱點' }
      ]
    },
    e5: {
      id: 'cap_e5', sourceUnitId: 'e5', mirrorForParty: true, name: '古代石魔像',
      crystal: { earth: 9, fire: 1 }, lv: 2, exp: 0, nextExp: 145, atkMult: 1.12, loyalty: 70, releaseGold: 105,
      hp: 1380, maxHp: 1380, mp: 110, maxMp: 110, agi: 82,
      skills: [
        { id: 'ps_golem_fist', name: '巨岩重拳', mp: 14, type: 'axe', hits: 1, mult: 1.48, vfx: 'qiankun', desc: '重裝斧系爆擊，威力驚人' },
        { id: 'ps_golem_wall', name: '古代岩壁', mp: 0, type: 'guard', hits: 0, mult: 0, desc: '進入絕對防禦姿態替主人扛傷' }
      ]
    }
  },

  // 8. 4 人主角與初始寵物小隊設定 (P1 玩家主控 ＋ P2~P4 固定編制 AI 隊友)
  party: [
    {
      id: 'p1', name: '辛 (紅髮劍士)', isAI: false, memberType: 'human', inParty: true, aiTag: '主控', aiStyle: 'player',
      crystalId: 'water5fire5', lv: 1, exp: 0, nextExp: 100, atkMult: 1.0,
      hp: 1200, maxHp: 1200, mp: 180, maxMp: 180, agi: 112, bp: 1, hasPet: true,
      statPoints: 0, allocatedStats: { vit: 0, str: 0, int: 0, agi: 0 },
      skills: [
        { id: 's_atk', name: '連擊・破', mp: 0, type: 'sword', hits: 2, mult: 0.74, vfx: 'slash_combo', desc: '2 段劍擊，Boost 會增加連擊段數' },
        { id: 's_flame', name: '陽炎火斬', mp: 24, type: 'fire', hits: 1, mult: 1.48, vfx: 'flame_slash', desc: '火屬性強力斬擊，剋制仙人掌與幽靈' },
        { id: 's_earth', name: '裂地重擊', mp: 28, type: 'earth', hits: 1, mult: 1.54, vfx: 'qiankun', desc: '地屬性重斬，剋制骸骨與法老' },
        { id: 's_guard', name: '聖盾防禦', mp: 0, type: 'buff', hits: 0, mult: 0, desc: '防禦架勢，大幅減輕 BOSS 蓄力大招傷害' }
      ],
      pet: {
        id: 'pet1', name: '水龍蜥', crystal: { water: 8, earth: 2 },
        lv: 1, exp: 0, nextExp: 100, atkMult: 1.0, loyalty: 100, releaseGold: 0,
        hp: 1050, maxHp: 1050, mp: 110, maxMp: 110, agi: 96,
        skills: [
          { id: 'ps_guard', name: '護衛擋刀', mp: 0, type: 'guard', hits: 0, mult: 0, desc: '強化前排防禦，替隊長分攤大招傷害' },
          { id: 'ps_water', name: '寒冰吐息', mp: 18, type: 'water', hits: 1, mult: 1.28, vfx: 'frost', desc: '水屬性吐息，可與隊長觸發合擊削盾' }
        ]
      }
    },
    {
      id: 'p2', name: '烏嚕 (戰斧少女)', isAI: true, memberType: 'ai', inParty: true, aiType: 'berserker', aiTag: '熱血狂戰', aiStyle: 'berserk',
      limitBreak: { stage: 1, maxStage: 5, bonusText: '斧擊爆發 +6%' },
      affinity: { lv: 2, exp: 45, nextExp: 100, maxLv: 10, title: '熱血戰友' },
      crystalId: 'fire5wind5', lv: 1, exp: 0, nextExp: 100, atkMult: 1.0,
      hp: 1320, maxHp: 1320, mp: 140, maxMp: 140, agi: 104, bp: 1, hasPet: false,
      skills: [
        { id: 's_qiankun', name: '乾坤一擲', mp: 26, type: 'axe', hits: 1, mult: 1.78, vfx: 'qiankun', desc: '招牌重斧爆發，專打破防目標' },
        { id: 's_earth', name: '大地重斧', mp: 20, type: 'earth', hits: 1, mult: 1.38, vfx: 'qiankun', desc: '附帶地屬性的裂地斬擊' },
        { id: 's_atk', name: '狂戰雙斧', mp: 0, type: 'axe', hits: 2, mult: 0.72, vfx: 'slash_combo', desc: '0 MP 雙段斧擊削盾' }
      ],
      pet: {
        id: 'pet2', name: '殺人螳螂', crystal: { wind: 7, earth: 3 },
        lv: 1, exp: 0, nextExp: 100, atkMult: 1.0, loyalty: 100, releaseGold: 0,
        hp: 860, maxHp: 860, mp: 90, maxMp: 90, agi: 118,
        skills: [
          { id: 'ps_scythe', name: '鐮刀連斬', mp: 0, type: 'axe', hits: 2, mult: 0.7, vfx: 'slash_combo', desc: '雙段斧系斬擊' },
          { id: 'ps_wind', name: '疾風切割', mp: 14, type: 'wind', hits: 1, mult: 1.22, vfx: 'wind_blade', desc: '風屬性切擊' }
        ]
      }
    },
    {
      id: 'p3', name: '托布 (金髮魔術師)', isAI: true, memberType: 'ai', inParty: true, aiType: 'tactician', aiTag: '弱點精算', aiStyle: 'tactical',
      limitBreak: { stage: 0, maxStage: 5, bonusText: '元素魔傷 +5%' },
      affinity: { lv: 1, exp: 60, nextExp: 100, maxLv: 10, title: '默契夥伴' },
      crystalId: 'earth5water5', lv: 1, exp: 0, nextExp: 100, atkMult: 1.0,
      hp: 960, maxHp: 960, mp: 290, maxMp: 290, agi: 98, bp: 1, hasPet: true,
      skills: [
        { id: 's_meteor', name: '超強隕石魔法', mp: 36, type: 'earth', aoe: true, hits: 1, mult: 1.32, vfx: 'meteor', desc: '全體地屬性隕石轟炸' },
        { id: 's_frost', name: '超強冰凍魔法', mp: 32, type: 'water', aoe: true, hits: 1, mult: 1.28, vfx: 'frost', desc: '全體水屬性冰柱突刺' },
        { id: 's_wind', name: '強風真空刃', mp: 24, type: 'wind', hits: 2, mult: 0.86, vfx: 'wind_blade', desc: '單體 2 段風刃精準削盾' },
        { id: 's_staff', name: '魔杖敲擊', mp: 0, type: 'staff', hits: 1, mult: 0.85, vfx: 'slash_combo', desc: '0 MP 杖系物理敲擊' }
      ],
      pet: {
        id: 'pet3', name: '綠翼使魔', crystal: { wind: 6, water: 4 },
        lv: 1, exp: 0, nextExp: 100, atkMult: 1.0, loyalty: 100, releaseGold: 0,
        hp: 780, maxHp: 780, mp: 160, maxMp: 160, agi: 106,
        skills: [
          { id: 'ps_sonic', name: '風之音波', mp: 0, type: 'wind', hits: 1, mult: 0.96, vfx: 'wind_blade', desc: '風屬性聲波攻擊' },
          { id: 'ps_ice', name: '冰箭協擊', mp: 12, type: 'water', hits: 1, mult: 1.22, vfx: 'frost', desc: '水屬性冰箭協同合擊' }
        ]
      }
    },
    {
      id: 'p4', name: '蘭斯 (精靈弓手)', isAI: true, memberType: 'ai', inParty: true, aiType: 'guardian', aiTag: '守護支援', aiStyle: 'support',
      limitBreak: { stage: 1, maxStage: 5, bonusText: '全隊速度 +4%' },
      affinity: { lv: 2, exp: 20, nextExp: 100, maxLv: 10, title: '信賴守護' },
      crystalId: 'wind5earth5', lv: 1, exp: 0, nextExp: 100, atkMult: 1.0,
      hp: 1060, maxHp: 1060, mp: 240, maxMp: 240, agi: 124, bp: 1, hasPet: true,
      skills: [
        { id: 's_multishot', name: '亂射', mp: 28, type: 'bow', aoe: true, hits: 2, mult: 0.72, vfx: 'multishot', desc: '全體 2 段箭雨掃射削盾' },
        { id: 's_heal', name: '超強補血魔法', mp: 34, type: 'heal', aoe: true, hits: 1, mult: 1.0, vfx: 'heal', desc: '全隊人寵大幅恢復 HP' },
        { id: 's_bow', name: '精準狙擊', mp: 0, type: 'bow', hits: 1, mult: 1.05, vfx: 'multishot', desc: '0 MP 弓系單體狙擊' }
      ],
      pet: {
        id: 'pet4', name: '赤目石像鬼', crystal: { fire: 6, earth: 4 },
        lv: 1, exp: 0, nextExp: 100, atkMult: 1.0, loyalty: 100, releaseGold: 0,
        hp: 1120, maxHp: 1120, mp: 120, maxMp: 120, agi: 92,
        skills: [
          { id: 'ps_fire', name: '赤炎吐息', mp: 14, type: 'fire', hits: 1, mult: 1.2, vfx: 'flame_slash', desc: '火屬性吐息攻擊' },
          { id: 'ps_stoneguard', name: '石翼守護', mp: 0, type: 'guard', hits: 0, mult: 0, desc: '展開石翼替主人擋下致命攻擊' }
        ]
      }
    }
  ],

  // 9. 雙探索區域 15×15 地圖與巡邏點／寶箱配置
  world: {
    gridSize: 15,
    tileSize: 2.0,
    zones: {
      desert: {
        name: '荒漠前哨營地',
        spawnGrid: [7, 12],
        bossGrid: [7, 2],
        portalReturnGrid: [6, 2],
        map: [
          [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
          [1,1,1,0,0,2,2,6,2,2,0,0,1,1,1],
          [1,1,0,0,0,2,2,2,2,2,0,0,0,1,1],
          [1,0,0,4,0,0,0,2,0,0,0,4,0,0,1],
          [1,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
          [1,0,4,0,0,1,0,0,0,1,0,0,4,0,1],
          [1,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
          [1,0,3,3,0,0,0,4,0,0,0,0,0,0,1],
          [1,0,3,3,0,0,0,0,0,0,0,4,0,0,1],
          [1,0,0,0,0,2,2,2,2,2,0,0,0,0,1],
          [1,0,4,0,0,2,2,5,2,2,0,0,0,0,1],
          [1,0,0,0,0,2,2,2,2,2,0,4,0,0,1],
          [1,1,0,0,0,0,2,2,2,0,0,0,0,1,1],
          [1,1,1,0,0,0,0,0,0,0,0,0,1,1,1],
          [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
        ],
        enemies: [
          { id: 'ow_patrol_1', name: '仙人掌巡邏隊', spriteId: 'e2', formationKey: 'patrol_cactus', scale: 1.52, isBoss: false, speed: 1.85, gridWaypoints: [[3, 4], [5, 8]] },
          { id: 'ow_patrol_2', name: '骸骨遺跡巡邏隊', spriteId: 'e3', formationKey: 'patrol_skeleton', scale: 1.62, isBoss: false, speed: 1.65, gridWaypoints: [[11, 5], [11, 9]] },
          { id: 'ow_boss', name: '荒漠狂暴沙魔 (BOSS)', spriteId: 'e1', formationKey: 'boss_sand', scale: 2.35, isBoss: true, speed: 0, gridWaypoints: [[7, 2]] }
        ],
        chests: []
      },
      dungeon: {
        name: '幽暗地下遺跡',
        spawnGrid: [7, 12],
        bossGrid: [7, 2],
        portalReturnGrid: [7, 12],
        map: [
          [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
          [1,1,1,1,2,2,2,2,2,2,2,1,1,1,1],
          [1,1,0,0,2,4,2,2,2,4,2,0,0,1,1],
          [1,0,0,0,2,2,2,2,2,2,2,0,0,0,1],
          [1,0,4,0,1,1,0,2,0,1,1,0,7,0,1],
          [1,0,0,0,0,0,0,2,0,0,0,0,0,0,1],
          [1,0,7,0,1,0,4,2,4,0,1,0,4,0,1],
          [1,0,0,0,1,0,0,2,0,0,1,0,0,0,1],
          [1,1,0,0,1,1,0,2,0,1,1,0,0,1,1],
          [1,0,0,0,0,0,0,2,0,0,0,0,0,0,1],
          [1,0,4,0,0,4,0,2,0,4,0,0,4,0,1],
          [1,0,0,0,0,0,0,2,0,0,0,0,0,0,1],
          [1,1,0,0,0,2,2,2,2,2,0,0,0,1,1],
          [1,1,1,1,1,2,2,6,2,2,1,1,1,1,1],
          [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
        ],
        enemies: [
          { id: 'ow_dun_wraith', name: '暗影幽靈巡邏隊', spriteId: 'e4', formationKey: 'patrol_wraith', scale: 1.56, isBoss: false, speed: 2.05, gridWaypoints: [[3, 9], [5, 5]] },
          { id: 'ow_dun_golem', name: '古代石魔像巡邏隊', spriteId: 'e5', formationKey: 'patrol_golem', scale: 1.88, isBoss: false, speed: 1.35, gridWaypoints: [[11, 9], [11, 5]] },
          { id: 'ow_dun_boss', name: '遺跡暗黑法老 (BOSS)', spriteId: 'e6', formationKey: 'boss_pharaoh', scale: 2.45, isBoss: true, speed: 0, gridWaypoints: [[7, 2]] }
        ],
        chests: [
          {
            id: 'chest_west', col: 2, row: 6,
            rewards: { label: '💰 $180 ＋ 🃏 封印卡×2 ＋ 🌿 萬能淨化草×2', gold: 180, sealCards: 2, items: { herb: 2 } }
          },
          {
            id: 'chest_east', col: 12, row: 4,
            rewards: { label: '💰 $220 ＋ 🧪 生命藥水×2 ＋ 🥖 旅人麵包×2', gold: 220, sealCards: 0, items: { potion: 2, bread: 2 } }
          }
        ]
      }
    }
  },

  // 10. 戰鬥傷害、水晶倍率、經驗曲線、忠誠度/叛逆暴走 與捕獲率公式規則 (任務 1.2 集中管理)
  rules: {
    crystal: {
      minMult: 0.75,
      maxMult: 1.30,
      advantageScale: 0.35,
      hintThresholdPct: 12
    },
    capture: {
      baseRate: 15,
      hpLostBonusMax: 45,
      brokenBonus: 35,
      minRate: 5,
      maxRate: 95,
      highChanceThreshold: 70
    },
    exp: {
      maxLevel: 10,
      nextExpGrowth: 1.45,
      hpGrowth: 1.12,
      mpGrowth: 1.10,
      atkMultStep: 0.10,
      agiStep: 3,
      releaseLvBonusGold: 20
    },
    loyalty: {
      max: 100,
      victoryGain: 5,
      nonoThreshold: 85,
      nonoTriggerChance: 0.20,
      nonoDamageMult: 1.35,
      nonoBaseDmgMin: 270,
      nonoBaseDmgRand: 65
    },
    combat: {
      baseDmgMin: 155,
      baseDmgRand: 40,
      weakMult: 1.35,
      breakMult: 2.0,
      boostStepMult: 0.55,
      comboMult: 1.35,
      healBase: 205,
      healBoostStep: 0.45,
      healPetRatio: 0.8,
      petGuardChance: 0.20,
      petrifyPhysDefMult: 0.5,
      poisonMaxHpRatio: 0.10,
      confuseSelfActChance: 0.72,
      confuseBaseDmgMin: 145,
      confuseBaseDmgRand: 55,
      enemyBaseDmgMin: 510,
      enemyBaseDmgRand: 125,
      bossUltBaseDmgMin: 420,
      bossUltBaseDmgRand: 90,
      bossUltDefendMult: 0.55,
      bossUltPetBaseDmgMin: 330,
      bossUltPetBaseDmgRand: 75,
      bossUltPetGuardMult: 0.5,
      bossChargeHpRatio: 0.6,
      bossChargeTurnInterval: 3,
      bossChargeShieldCap: 5,
      maxBp: 5,
      maxBoostLevel: 3,
      bpGainWithPet: 1,
      bpGainSolo: 2
    }
  },

  // 11. 雙 BOSS 通關進度與榮譽結算純資料設定 (任務 2.2.1a / 2.2.1b)
  completion: {
    bosses: [
      { id: 'e1', name: '荒漠狂暴沙魔', shortName: '沙魔', zone: 'desert' },
      { id: 'e6', name: '遺跡暗黑法老', shortName: '法老', zone: 'dungeon' }
    ],
    scoring: {
      baseClearScore: 400,
      turnEfficiencyBase: 300,
      turnPenaltyPerTurn: 8,
      turnEfficiencyMin: 0,
      bestiarySeenPoint: 20,
      bestiaryCapturedPoint: 35,
      chestOpenedPoint: 60,
      capturedPetPoint: 25,
      capturedPetCap: 6
    },
    ranks: [
      {
        grade: 'S',
        minScore: 900,
        title: '傳說魔力旅人',
        badge: '🏆',
        comment: '以極高效率制霸荒漠與遺跡雙王，圖鑑與寵物收藏皆臻完美！'
      },
      {
        grade: 'A',
        minScore: 680,
        title: '遺跡征服者',
        badge: '🥇',
        comment: '穩健擊破雙區強敵，展現出卓越的戰術調度與冒險實力。'
      },
      {
        grade: 'B',
        minScore: 0,
        title: '荒漠開拓者',
        badge: '🥈',
        comment: '成功討伐荒漠與地下遺跡雙王！繼續探索收服寵物與寶箱可衝刺更高評價。'
      }
    ]
  },

  // 12. 任務 3.5.1：紙娃娃裝備目錄與初始配置（純 JSON）
  equipment: {
    slots: ['head', 'weapon', 'armor', 'accessory'],
    catalog: {
      eq_head_band: { id: 'eq_head_band', name: '旅人頭巾', slot: 'head', icon: '🧢', bonus: { maxHp: 60, maxMp: 15, atkMult: 0, agi: 3 }, desc: '輕便耐磨的荒漠頭巾，小幅提升生命與敏捷' },
      eq_head_helm: { id: 'eq_head_helm', name: '青銅騎士盔', slot: 'head', icon: '🪖', bonus: { maxHp: 140, maxMp: 0, atkMult: 0.02, agi: 0 }, desc: '堅固的青銅護盔，大幅強化前排生存力' },
      eq_wpn_iron: { id: 'eq_wpn_iron', name: '赤焰短劍', slot: 'weapon', icon: '🗡️', bonus: { maxHp: 0, maxMp: 0, atkMult: 0.08, agi: 2 }, desc: '旅人城鐵匠鍛造的短劍，均衡提升輸出與出手速度' },
      eq_wpn_greatsword: { id: 'eq_wpn_greatsword', name: '沙暴重劍', slot: 'weapon', icon: '⚔️', bonus: { maxHp: 50, maxMp: 0, atkMult: 0.14, agi: -2 }, desc: '高傷害荒漠重劍，略降敏捷換取爆發斬擊' },
      eq_arm_leather: { id: 'eq_arm_leather', name: '荒漠輕皮甲', slot: 'armor', icon: '🦺', bonus: { maxHp: 110, maxMp: 10, atkMult: 0, agi: 4 }, desc: '透氣輕甲，兼顧防禦與閃避身法' },
      eq_acc_charm: { id: 'eq_acc_charm', name: '精靈護符', slot: 'accessory', icon: '🧿', bonus: { maxHp: 40, maxMp: 35, atkMult: 0.03, agi: 3 }, desc: '蘊含精靈微光的護身符，強化魔力與全屬性' }
    },
    startingEquipped: {
      head: 'eq_head_band',
      weapon: 'eq_wpn_iron',
      armor: 'eq_arm_leather',
      accessory: null
    },
    startingBag: ['eq_head_helm', 'eq_wpn_greatsword', 'eq_acc_charm']
  },

  // 13. 任務 3.7.1：圖鑑 NPC 名冊（純 JSON）
  codexNpcs: [
    {
      id: 'npc_camp_alchemist',
      name: '營火鍊金師・巴爾',
      role: '營火補給與水晶鍛造',
      location: '荒漠前哨營地 (7, 10)',
      icon: '🔥',
      services: ['免費回復 HP', '補魔 $1/點', '更換 10 點元素水晶'],
      desc: '駐守在荒漠營火旁的老鍊金師，協助冒險者調整元素水晶配比與恢復體力。'
    },
    {
      id: 'npc_merchant_luna',
      name: '旅人商隊官・露娜',
      role: '道具與封印卡商販',
      location: '荒漠前哨營地・營火市集',
      icon: '🎒',
      services: ['販售藥水／麵包／淨化草', '販售精靈盟約封印卡', '寵物肉乾餵食'],
      desc: '往返旅人城與荒漠前哨的補給商，總能在危機前備齊封印卡與續航藥水。'
    },
    {
      id: 'npc_gate_keeper',
      name: '遺跡守望者・卡爾',
      role: '地下遺跡傳送石門引導',
      location: '荒漠北方石門 (7, 1)',
      icon: '🗿',
      services: ['開啟幽暗地下遺跡傳送', '提供雙 BOSS 弱點情報'],
      desc: '看守古代傳送石門的資深探險家，紀錄著沙魔與暗黑法老的行動規律。'
    }
  ],

  // 14. 任務 3.13：AI 旅伴職業作戰模式設定（純 JSON，零函式、零 Three.js 物件）
  aiProfiles: {
    defaults: {
      targetPriority: ['chargingBoss', 'focusOrder', 'broken', 'weakness', 'lowestShield', 'lowestHp'],
      healThreshold: 0,
      emergencyHealThreshold: 0,
      emergencyHealBoost: 0,
      mpReserveRatio: 0.20,
      bossMpReserveRatio: 0.05,
      allowDefend: true,
      defendOnChargingBossNoBreak: true,
      defendLowHpRatio: 0.30,
      sealProtection: {
        enabled: true,
        avoidAoeOnSealedTarget: true,
        fallbackAction: 'defend'
      },
      statusReaction: {
        mode: 'cautious',
        lowMpSkillMaxCost: 24,
        selfPreserveHpRatio: 0.65
      },
      boostRules: {
        onChargingBoss: 1,
        onBroken: 1,
        onMaxBp: 2,
        minBpForMaxSpend: 4,
        onAoeMinEnemies: 3,
        aoeBoost: 0
      },
      captainOrders: {
        focusRespectsEmergencyHeal: false,
        respectMaxBoostOrder: true
      },
      petSynergy: {
        matchMasterTarget: true,
        preferWeaknessSkill: true,
        onMasterSupport: 'guard',
        finishHpRatio: 0.38,
        guardOwnerHpRatio: 0.65,
        guardOnChargingBoss: false
      },
      personalityVariance: 0.10
    },
    berserker: {
      label: '熱血狂戰',
      role: 'burst_dps',
      targetPriority: ['chargingBoss', 'broken', 'focusOrder', 'lowestHp', 'lowestShield'],
      healThreshold: 0,
      emergencyHealThreshold: 0,
      emergencyHealBoost: 0,
      mpReserveRatio: 0.10,
      bossMpReserveRatio: 0.0,
      allowDefend: false,
      defendOnChargingBossNoBreak: false,
      defendLowHpRatio: 0,
      sealProtection: {
        enabled: true,
        avoidAoeOnSealedTarget: true,
        fallbackAction: 'defend'
      },
      statusReaction: {
        mode: 'push_through',
        lowMpSkillMaxCost: 99,
        selfPreserveHpRatio: 0
      },
      boostRules: {
        onChargingBoss: 2,
        onBroken: 3,
        onMaxBp: 3,
        minBpForMaxSpend: 3,
        onAoeMinEnemies: 99,
        aoeBoost: 0
      },
      captainOrders: {
        focusRespectsEmergencyHeal: false,
        respectMaxBoostOrder: true
      },
      petSynergy: {
        matchMasterTarget: true,
        preferWeaknessSkill: true,
        onMasterSupport: 'finish',
        finishHpRatio: 0.45,
        guardOwnerHpRatio: 0,
        guardOnChargingBoss: false
      },
      personalityVariance: 0.12,
      barks: {
        breakBoss: '「BOSS 正在蓄力！看我用戰斧打斷牠！」',
        boostBroken: '「破防了！吃我滿 Boost 乾坤一擲！」',
        boostMax: '「熱血沸騰！全開 BP 砸下去！」',
        sealProtectSwitch: '「隊長要收服那隻？好，我先劈{target}！」',
        sealProtectHold: '「忍住不砍！隊長快丟封印卡，我先收斧防禦！」',
        statusPersist: '「這點異常算什麼！硬撐照樣雙斧砸向{target}！」',
        focusOrder: '「收到集火號令！目標{target}，雙斧全開！」',
        mpFallback: '「魔力見底，直接雙斧平砍照樣拆{target}！」',
        normal: '「鎖定{target}，雙重重斧連擊！」'
      }
    },
    tactician: {
      label: '弱點精算',
      role: 'weakness_breaker',
      targetPriority: ['chargingBoss', 'focusOrder', 'weakness', 'lowestShield', 'broken', 'lowestHp'],
      healThreshold: 0,
      emergencyHealThreshold: 0,
      emergencyHealBoost: 0,
      mpReserveRatio: 0.35,
      bossMpReserveRatio: 0.08,
      allowDefend: true,
      defendOnChargingBossNoBreak: true,
      defendLowHpRatio: 0.25,
      sealProtection: {
        enabled: true,
        avoidAoeOnSealedTarget: true,
        fallbackAction: 'defend'
      },
      statusReaction: {
        mode: 'low_mp',
        lowMpSkillMaxCost: 24,
        selfPreserveHpRatio: 0.30
      },
      boostRules: {
        onChargingBoss: 2,
        onBroken: 1,
        onMaxBp: 2,
        minBpForMaxSpend: 4,
        onAoeMinEnemies: 2,
        aoeBoost: 1
      },
      captainOrders: {
        focusRespectsEmergencyHeal: false,
        respectMaxBoostOrder: true
      },
      petSynergy: {
        matchMasterTarget: true,
        preferWeaknessSkill: true,
        onMasterSupport: 'finish',
        finishHpRatio: 0.35,
        guardOwnerHpRatio: 0.40,
        guardOnChargingBoss: false
      },
      personalityVariance: 0.08,
      barks: {
        breakBoss: '「偵測到毀滅蓄力！精算弱點削盾啟動！」',
        defendBoss: '「缺乏有效破盾屬性，先舉杖防禦減傷！」',
        sealProtectSwitch: '「避開隊長封印目標，改為精算打擊{target}！」',
        sealProtectHold: '「避免誤殺封印目標，本回合轉入防禦待機。」',
        statusLowMp: '「狀態受干擾，改用低耗魔{skill}維持節奏。」',
        focusOrder: '「依隊長號令鎖定{target}，使魔同步合擊！」',
        weaknessHit: '「弱點分析命中{target}，詠唱{skill}＋使魔合擊！」',
        aoeCover: '「複數魔物聚集，全體魔法覆蓋打擊！」',
        mpReserve: '「保留魔力餘量，先以魔杖牽制{target}。」',
        normal: '「目標{target}護盾最少，精準施放{skill}！」'
      }
    },
    guardian: {
      label: '守護支援',
      role: 'healer_support',
      targetPriority: ['chargingBoss', 'focusOrder', 'lowestShield', 'weakness', 'lowestHp'],
      healThreshold: 0.68,
      emergencyHealThreshold: 0.40,
      emergencyHealBoost: 1,
      mpReserveRatio: 0.25,
      bossMpReserveRatio: 0.05,
      allowDefend: true,
      defendOnChargingBossNoBreak: true,
      defendLowHpRatio: 0.32,
      sealProtection: {
        enabled: true,
        avoidAoeOnSealedTarget: true,
        fallbackAction: 'heal'
      },
      statusReaction: {
        mode: 'self_preserve',
        lowMpSkillMaxCost: 28,
        selfPreserveHpRatio: 0.72
      },
      boostRules: {
        onChargingBoss: 1,
        onBroken: 1,
        onMaxBp: 2,
        minBpForMaxSpend: 4,
        onAoeMinEnemies: 2,
        aoeBoost: 0
      },
      captainOrders: {
        focusRespectsEmergencyHeal: true,
        respectMaxBoostOrder: true
      },
      petSynergy: {
        matchMasterTarget: true,
        preferWeaknessSkill: true,
        onMasterSupport: 'guard',
        finishHpRatio: 0.30,
        guardOwnerHpRatio: 0.75,
        guardOnChargingBoss: true
      },
      personalityVariance: 0.08,
      barks: {
        emergencyHeal: '「{ally}血線危急！增幅詠唱超強補血！」',
        heal: '「{ally}撐住！立刻詠唱超強補血！」',
        breakBoss: '「箭雨支援破盾，別讓 BOSS 蓄力得逞！」',
        defendBoss: '「無法直接破盾，我先防禦並讓石像鬼護衛！」',
        sealProtectSwitch: '「避開封印目標，改為點射{target}掩護！」',
        sealProtectHold: '「保護隊長封印目標，我先防禦並由石像鬼待命！」',
        statusDistress: '「我中異常狀態了！隊長麻煩支援淨化，我先穩住防線！」',
        focusOrder: '「收到集火號令！支援射擊{target}！」',
        aoeShred: '「隊伍狀態良好，亂射覆蓋全場破盾！」',
        mpReserve: '「保留補血魔力，以精準弓箭牽制{target}！」',
        normal: '「精準鎖定{target}，支援隊伍推進！」'
      }
    }
  }
};

// 掛載至全域方便開發除錯或直接 JSON.stringify(GAME_DATA) 匯出為 Sprint 5 外部設定檔
// 任務 1.2 第 4 步：純資料層 JSON 序列化驗證工具 (確保零函式、零 Three.js 執行期物件混雜)
export function verifyGameDataPurity(data = GAME_DATA) {
  const issues = [];
  const seen = new WeakSet();
  const walk = (val, path) => {
    if (val === null) return;
    const t = typeof val;
    if (t === 'function') {
      issues.push(`發現函式: ${path}`);
      return;
    }
    if (t === 'undefined' || t === 'symbol' || t === 'bigint') {
      issues.push(`發現非 JSON 型別 (${t}): ${path}`);
      return;
    }
    if (t === 'number' && !Number.isFinite(val)) {
      issues.push(`發現非有限數值 (${val}): ${path}`);
      return;
    }
    if (t === 'object') {
      if (seen.has(val)) {
        issues.push(`發現循環參照: ${path}`);
        return;
      }
      seen.add(val);
      if (val.isObject3D || val.isTexture || val.isMaterial || val.isVector3) {
        issues.push(`發現 Three.js 物件: ${path}`);
        return;
      }
      if (Array.isArray(val)) {
        val.forEach((item, idx) => walk(item, `${path}[${idx}]`));
      } else {
        Object.keys(val).forEach(k => walk(val[k], `${path}.${k}`));
      }
    }
  };
  walk(data, 'GAME_DATA');
  let serialized = '';
  try {
    serialized = JSON.stringify(data);
    JSON.parse(serialized);
  } catch (err) {
    issues.push(`JSON.stringify 失敗: ${err.message}`);
  }
  return {
    valid: issues.length === 0,
    topLevelKeys: Object.keys(data),
    byteLength: serialized.length,
    issues
  };
}
// 唯讀別名常數（統一指向 GAME_DATA，確保單一事實來源）
export const CRYSTAL_CATALOG = GAME_DATA.crystals.catalog;
export const CRYSTAL_COUNTERS = GAME_DATA.crystals.counters;
export const ITEM_CATALOG = GAME_DATA.items;
export const STATUS_META = GAME_DATA.statuses;
export const BESTIARY_CATALOG = GAME_DATA.bestiary;
export const ENEMY_FORMATIONS = GAME_DATA.formations;
export const CAPTURED_MONSTER_TEMPLATES = GAME_DATA.capturedPets;
export const PARTY_TEMPLATE = GAME_DATA.party;
export const OW_GRID_SIZE = GAME_DATA.world.gridSize;
export const OW_TILE_SIZE = GAME_DATA.world.tileSize;
export const OVERWORLD_MAP = GAME_DATA.world.zones.desert.map;
export const DUNGEON_MAP = GAME_DATA.world.zones.dungeon.map;
